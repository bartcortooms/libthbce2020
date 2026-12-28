// The Cep of a building whose plant also serves other buildings: what the plant uses in an hour depends on what all of them
// ask (AMB-256). So all are calculated together, and only the building of the visitor is shown. It is calculated in the worker.
import { compileDeclaration, simulateBuildings } from '../../dist/index.js'
import { computed } from './figures.ts'
import type { Climate, Progress, Study, StudyDeclaration, ZonesReport } from '../../dist/index.js'
import type { AnnualReport } from './types.ts'

export interface OnePlant {
  /** Every building on the plant with the study of each of its zones, in the order of the file. */
  buildings: readonly (readonly StudyDeclaration[])[]
  /** The place of the building that the visitor chose. */
  here: number
}
/** The buildings on the plant of a house. Nothing for a house whose plant is its own. */
export const plantOf = (house: unknown) => (house as { onePlant?: OnePlant }).onePlant

export type Amounts = Pick<AnnualReport, 'cep' | 'cepNr' | 'finalEnergy'>
/** The amounts of a building. How they come about is in the year of each zone. The page has no picture of that yet, and only names the edition. */
export function amountsOf({
  cep,
  cepNr,
  finalEnergy,
  zones
}: Omit<ZonesReport, 'version' | 'climate' | 'areaM2' | 'flats'>) {
  const { cep: first } = zones[0],
    detail = computed(first) ? { edition: first.detail.edition } : {}
  return { cep: { ...cep, detail }, cepNr, finalEnergy } as unknown as Amounts
}

interface Asked {
  /** The rules of the calculation. They hold for every building on the plant. */
  assume: (study: Study) => Study
  progress?: ((progress: Progress) => void) | undefined
}
/** Nothing when the library refuses the buildings together. */
export async function yearOnPlant(
  { buildings, here }: OnePlant,
  climate: Climate,
  { assume, progress }: Asked
): Promise<Amounts | undefined> {
  let done = 0
  try {
    const studies = buildings.map(zones => zones.map(zone => assume(compileDeclaration(zone, climate)))),
      report = await simulateBuildings(studies, {
        indicators: ['finalEnergy', 'cep', 'cepNr'],
        // Cep takes the summer of every building too. For the page all of it is the wait for one figure.
        onProgress({ mode, completed, total }) {
          done = Math.max(done, ((mode === 'thc' ? 1 : 0) + completed / total) / 2)
          progress?.({ mode: 'thc', completed: done * total, total })
        }
      })
    return amountsOf(report.buildings[here])
  } catch (error) {
    console.warn(error)
    return
  }
}
