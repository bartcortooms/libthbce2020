// What the fast calculation knows of a building with several uses: its Bbio and its Cep, those of the part on screen and the DH
// of that part. Where boilers or a heat network serve several uses, they are calculated together (AMB-462). In the worker.
import { prepare } from './compile.ts'
import { useFrom } from './uses-year.ts'
import { areaOfPart, besideOf, hasCepBeside, hasCommonPlant, isLeftOpen } from './uses.ts'
import { highest, isInParts } from './parts.ts'
import type { FastCalculator } from '../../fast/index.js'
import type { BioclimaticDeclaration, Climate, Study, UseOfBuilding } from '../../dist/index.js'
import type { AnyFigure, Declared, Rules } from './types.ts'

type Values = Partial<Record<AnyFigure, number>>
export interface QuickOfUses {
  /** Those of the building, with the DH of the part on screen. */
  values: Values
  /** The Bbio and the Cep of the part on screen. */
  ofPart: Values
  /** The DH of each part of a use in parts. */
  dhOf?: readonly number[]
}
type Equipped = Partial<BioclimaticDeclaration> & {
  installation?: { components?: readonly { installation?: { servesOtherUses?: true; tank?: unknown } }[] }
  parts?: readonly (Equipped | null)[]
}
const some = (own: Equipped, is: (part: Equipped) => boolean): boolean =>
  (own.parts ?? [own]).some(part => part && is(part))
/**
 * Whether the two calculations can have the Cep of these homes more than a step apart: the plant heats their water without a
 * tank and not that of another use, and they divide otherwise what it uses while nobody draws any (docs/fast.md).
 */
const isApart = (homes: Equipped, others: readonly Equipped[]) =>
  some(homes, ({ installation }) =>
    Boolean(installation?.components?.some(({ installation: own }) => own?.servesOtherUses && !own.tank))
  ) &&
  others.some(other =>
    some(other, ({ officeEquipment: own }) => {
      const heating = own?.heating
      return heating !== undefined && 'connection' in heating && own?.hotWater?.kind !== 'FROM_THE_BOILER'
    })
  )
/** The DH of the part on screen, or of each of its parts. Without a common plant it does not depend on the others, which may have no equipment. */
function summersOf(fast: FastCalculator, house: Declared, own: Study, uses: () => readonly UseOfBuilding[]) {
  if (!hasCommonPlant(house) && !isInParts(house)) {
    const summer = fast.dh(own)
    return summer.refused ? [] : [summer.dh]
  }
  const all = fast.dhUses(uses())
  return all.refused ? [] : all.uses[0].zones.flatMap(({ groups }) => groups.map(({ dh }) => dh))
}
/** A figure that it refuses is left out. */
export function quickOfUses(
  fast: FastCalculator,
  house: Declared,
  climate: Climate,
  rules: Rules,
  assume: (study: Study) => Study
): QuickOfUses {
  const houses = [house, ...besideOf(house)!.map(({ declaration }) => declaration as Declared)],
    found: QuickOfUses = { values: {}, ofPart: {} },
    studies = houses.map(own => assume(prepare(own, climate))),
    needs = studies.map(study => fast.bbio(study)),
    areas = houses.map(own => areaOfPart(own as Parameters<typeof areaOfPart>[0])),
    known = needs.flatMap(need => (need.refused ? [] : [need.bbio]))
  if (known.length === houses.length) {
    found.ofPart.bbio = known[0]
    found.values.bbio =
      known.reduce((sum, bbio, i) => sum + bbio * areas[i], 0) / areas.reduce((sum, area) => sum + area, 0)
  }
  const uses = () => houses.map((own, i) => useFrom(own, climate, assume, String(i))),
    year = hasCepBeside(house) && !isLeftOpen(house, rules) ? fast.cepUses(uses()) : undefined
  if (year && !year.refused) {
    const [{ cep, cepNr }] = year.uses
    Object.assign(found.values, { cep: year.cep, cepNr: year.cepNr })
    if (!isApart(house as Equipped, houses.slice(1) as Equipped[])) Object.assign(found.ofPart, { cep, cepNr })
  }
  const summers = summersOf(fast, house, studies[0], uses)
  const top = highest(summers)
  if (top !== undefined) found.values.dh = summers[top]
  return { ...found, ...(isInParts(house) && summers.length ? { dhOf: summers } : {}) }
}
