// The Cep of a building whose plant also serves other buildings: what the plant uses in an hour depends on what all of them
// ask (AMB-256). So all are calculated together, and only the building of the visitor is shown. It is calculated in the worker.
import { compileDeclaration, simulateBuildings } from '../../dist/index.js'
import { amountsOf, energyOf, homesIn, othersOf } from './building-energy.ts'
import type { Climate, Progress, Study, StudyDeclaration } from '../../dist/index.js'
import type { Amounts, Member } from './building-energy.ts'
import type { Curves, YearStep } from './types.ts'

export interface OnePlant {
  /** Every building on the plant with the study of each of its zones, in the order of the file. */
  buildings: readonly (readonly StudyDeclaration[])[]
  /** The place of the building that the visitor chose. */
  here: number
}
/** The buildings on the plant of a house. Nothing for a house whose plant is its own. */
export const plantOf = (house: unknown) => (house as { onePlant?: OnePlant }).onePlant
/** The other buildings on it: how many they are, and how many flats they have together. */
export function besidesOf(house: unknown) {
  const plant = plantOf(house)
  if (!plant || plant.buildings.length < 2) return
  const others = plant.buildings.filter((_, i) => i !== plant.here)
  return { count: others.length, homes: others.flat().reduce((sum, zone) => sum + homesIn(zone), 0) }
}

interface Asked {
  /** The rules of the calculation. They hold for every building on the plant. */
  assume: (study: Study) => Study
  progress?: ((progress: YearStep) => void) | undefined
  /** The hours are wanted for a picture. The figures are told as soon as they are there: the hours take another year. */
  figures?: ((amounts: Amounts) => void) | undefined
}
interface PlantYear {
  amounts: Amounts
  /** Only where the hours were wanted. */
  curves: Pick<Curves, 'energy' | 'others'>
}
/** Nothing when the library refuses the buildings together. */
export async function yearOnPlant(
  { buildings, here }: OnePlant,
  climate: Climate,
  { assume, progress, figures }: Asked
): Promise<PlantYear | undefined> {
  const years = figures ? 3 : 2
  let done = 0
  /** For the page all of it is the wait for one figure. */
  const from =
    (first: number) =>
    ({ mode, completed, total }: Progress) => {
      done = Math.max(done, (first + (mode === 'thc' && !first ? 1 : 0) + completed / total) / years)
      progress?.({ mode: 'thc', completed: done * total, total, hour: completed })
    }
  try {
    const studies = buildings.map(zones => zones.map(zone => assume(compileDeclaration(zone, climate)))),
      membersOf = (reports: Awaited<ReturnType<typeof simulateBuildings>>['buildings']) =>
        reports.map(({ zones }, b) =>
          zones.map((report, zone): Member => ({ report, homes: homesIn(buildings[b][zone]) }))
        ),
      // Cep takes the summer of every building too.
      whole = await simulateBuildings(studies, {
        indicators: ['finalEnergy', 'cep', 'cepNr'],
        progressEvery: 'day',
        onProgress: from(0)
      }),
      amounts = amountsOf(whole.buildings[here], membersOf(whole.buildings)[here], true)
    if (!figures) return { amounts, curves: {} }
    figures(amounts)
    // The records of a summer take twenty times as much room as those of the energy, for every building. So the hours come
    // from a year of the energy alone, which takes about as long as keeping those records.
    const hours = await simulateBuildings(studies, {
        indicators: ['finalEnergy'],
        hours: 'all',
        progressEvery: 'day',
        onProgress: from(2)
      }),
      members = membersOf(hours.buildings)
    return {
      amounts,
      curves: {
        energy: energyOf(members[here]),
        ...(members.length > 1 ? { others: othersOf(members.filter((_, b) => b !== here).flat()) } : {})
      }
    }
  } catch (error) {
    console.warn(error)
    return
  }
}
