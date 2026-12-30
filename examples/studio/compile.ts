// Every kind of house that the page knows, prepared for its year: a house, a drawing or a shell, one that is described
// by its shape, or an expanded envelope, alone or with its equipment, such as an opened study.
import { compile, compileBioclimatic, compileDeclaration, compileShape, isShaped } from '../../dist/index.js'
import type { BioclimaticDeclaration, Climate, DesignInput, House, Study, StudyDeclaration } from '../../dist/index.js'
import { isInParts, prepareParts } from './parts.ts'
import { useOf, withoutBeside } from './uses.ts'
import { whyBbioOnly } from './use-words.ts'
import type { Declared } from './types.ts'

/** An expanded declaration has component lists in place of a drawable geometry, and a building in place of a compact site. */
const isListed = (house: Declared) => Boolean((house as BioclimaticDeclaration)?.building) && !(house as House).site
/** An expanded envelope with its equipment, as an opened study can have it. */
const isInstalled = (house: Declared): house is StudyDeclaration =>
  isListed(house) && Boolean((house as StudyDeclaration).installation)
/** Offices or another building without homes, with the equipment that its DH needs: its own, or that of each of its groups. */
export const hasOfficeDh = (house: Declared) =>
  (isInParts(house) ? house.parts : [house]).some(own => Boolean((own as BioclimaticDeclaration)?.officeEquipment))
/** A building without homes with all the equipment that its Cep needs too, in each of its groups: the reader gives no heating otherwise. Beside homes offices have no Cep of their own (AMB-463), and some uses have none yet. */
export const hasOfficeCep = (house: Declared) =>
  !useOf(house) &&
  (isInParts(house) ? house.parts : [house]).every(own => {
    const { heating, hotWater } = (own as BioclimaticDeclaration)?.officeEquipment ?? {}
    return Boolean(heating && hotWater) && !whyBbioOnly(own)
  })
/** An expanded envelope without equipment. */
export const isExpanded = (house: Declared): house is BioclimaticDeclaration =>
  isListed(house) && !isInstalled(house) && !isInParts(house)

export const prepare = (declared: Declared, climate: Climate): Study => {
  const house = withoutBeside(declared)
  // The year of a building in parts is put together in the worker.
  if (isInParts(house)) return prepareParts(house, climate).whole
  if (isExpanded(house)) return compileBioclimatic(house, climate)
  if (isInstalled(house)) {
    // The buildings beside it on one plant only count for its Cep: see plant-year.ts.
    const own = { ...house } as StudyDeclaration & { onePlant?: unknown }
    delete own.onePlant
    return compileDeclaration(own, climate)
  }
  return isShaped(house) ? compileShape(house, climate) : compile(house as DesignInput, climate)
}
