// Every kind of house that the page knows, prepared for its year: a house, a drawing or a shell, one that is described
// by its shape, or an expanded envelope, alone or with its equipment, such as an opened study.
import { compile, compileBioclimatic, compileDeclaration, compileShape, isShaped } from '../../dist/index.js'
import type { BioclimaticDeclaration, Climate, DesignInput, House, Study, StudyDeclaration } from '../../dist/index.js'
import { isTwoParts, prepareParts } from './two-parts.ts'
import type { Declared } from './types.ts'

/** An expanded declaration has component lists in place of a drawable geometry, and a building in place of a compact site. */
const isListed = (house: Declared) => Boolean((house as BioclimaticDeclaration)?.building) && !(house as House).site
/** An expanded envelope with its equipment, as an opened study can have it. */
const isInstalled = (house: Declared): house is StudyDeclaration =>
  isListed(house) && Boolean((house as StudyDeclaration).installation)
/** An expanded envelope without equipment. */
export const isExpanded = (house: Declared): house is BioclimaticDeclaration =>
  isListed(house) && !isInstalled(house) && !isTwoParts(house)

export const prepare = (house: Declared, climate: Climate): Study => {
  // The year of a building in two parts is put together in the worker.
  if (isTwoParts(house)) return prepareParts(house, climate).whole
  if (isExpanded(house)) return compileBioclimatic(house, climate)
  if (isInstalled(house)) return compileDeclaration(house, climate)
  return isShaped(house) ? compileShape(house, climate) : compile(house as DesignInput, climate)
}
