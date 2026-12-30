// Homes and offices in one building of a study (AMB-460 to AMB-464). The page shows one of them at a time, as a building of its own, with
// the envelope of the other beside it: the Bbio in the file is that of both together. Nothing here is drawn.
import { L } from './i18n.ts'
import type { BioclimaticDeclaration } from '../../dist/index.js'
import type { BuildingBbio } from './types.ts'

export type Use = 'homes' | 'offices'
export const uses: readonly Use[] = ['homes', 'offices']
/** What stands in the same building as the part on screen. */
export interface Beside {
  use: Use
  declaration: BioclimaticDeclaration
}
/** The other part of the building of a declaration. Nothing for a building with one use. */
export const besideOf = (house: unknown) => (house as { beside?: Beside } | undefined)?.beside
/** Which part of its building a declaration is, where that has two uses. */
export const useOf = (house: unknown): Use | undefined => {
  const beside = besideOf(house)
  return beside && (beside.use === 'homes' ? 'offices' : 'homes')
}
/** The declaration as the library takes it. */
export function withoutBeside<House>(house: House): House {
  if (!besideOf(house)) return house
  const own = { ...house } as House & { beside?: Beside }
  delete own.beside
  return own
}
export const useNames = (use: Use) =>
  use === 'homes'
    ? {
        title: L('Logements', 'Homes'),
        the: L('la partie logements', 'the part with homes'),
        of: L('de la partie logements', 'of the part with homes'),
        own: L('des logements', 'of the homes'),
        inStudy: L('Les logements de l’étude', 'The homes of the study')
      }
    : {
        title: L('Bureaux', 'Offices'),
        the: L('la partie bureaux', 'the part with offices'),
        of: L('de la partie bureaux', 'of the part with offices'),
        own: L('des bureaux', 'of the offices'),
        inStudy: L('Les bureaux de l’étude', 'The offices of the study')
      }

/** The floor area that Bbio counts for a part. */
export const areaOfPart = ({ building }: Pick<BioclimaticDeclaration, 'building'>) =>
  building.regulatoryReferenceSurface?.value ??
  building.zones.reduce((sum, { groups }) => sum + groups.reduce((all, { area }) => all + area, 0), 0)

type Needs = Record<'heating' | 'cooling' | 'lighting', number>
export interface CalculatedBbio {
  value: number
  detail: { weightedComponents: Needs; annualEnergy: Needs; referenceSurface: { value: number } }
}
/** The Bbio of a building from those of its parts: their mean by floor area, need by need (Annexe II, and `simulateBbioParts`). */
export function bbioOfBuilding(parts: readonly CalculatedBbio[]): BuildingBbio {
  const area = parts.reduce((sum, { detail }) => sum + detail.referenceSurface.value, 0),
    mean = (of: (part: CalculatedBbio) => number) =>
      parts.reduce((sum, part) => sum + of(part) * part.detail.referenceSurface.value, 0) / area,
    each = (of: (part: CalculatedBbio) => Needs): Needs => ({
      heating: mean(part => of(part).heating),
      cooling: mean(part => of(part).cooling),
      lighting: mean(part => of(part).lighting)
    })
  return {
    value: mean(({ value }) => value),
    areaM2: area,
    points: each(({ detail }) => detail.weightedComponents),
    kWhM2: each(({ detail: { annualEnergy, referenceSurface } }) => ({
      heating: annualEnergy.heating / 1000 / referenceSurface.value,
      cooling: annualEnergy.cooling / 1000 / referenceSurface.value,
      lighting: annualEnergy.lighting / 1000 / referenceSurface.value
    }))
  }
}
