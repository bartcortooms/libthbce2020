// Every kind of house that the page knows, prepared for its year: a house, a drawing or a shell, one that is described
// by its shape, or an expanded envelope such as an opened study.
import { compile, compileBioclimatic, compileShape, isShaped } from '../../dist/index.js'
import type { BioclimaticDeclaration, Climate, DesignInput, House, Study } from '../../dist/index.js'
import type { Declared } from './types.ts'

/** Whether it is an expanded envelope: it has a building in place of a compact site. */
const isEnvelope = (house: Declared): house is BioclimaticDeclaration =>
  Boolean((house as BioclimaticDeclaration)?.building) && !(house as House).site
export const prepare = (house: Declared, climate: Climate): Study =>
  isEnvelope(house)
    ? compileBioclimatic(house, climate)
    : isShaped(house)
      ? compileShape(house, climate)
      : compile(house as DesignInput, climate)
