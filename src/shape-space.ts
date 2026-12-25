// What the parts of a described house share when they stand against an unheated space, and the note that says where a value comes from.
import type { ShapeEnvelope } from './any-shape.js'
import type { StudyDeclaration } from './house.js'

export type Claim = StudyDeclaration['assumptions'][number]
export const claim = (inputPath: string, componentId: string, source: string): Claim =>
  ({ inputPath, componentId, basis: 'SOURCE_DECLARATION', source, description: 'Operand of the described shape at ' + inputPath + '.' })

/** The entries of Tables 2 to 5 of Annexe IV §1.5.2 for an unheated space. */
export const tableOf = ({ aiuInsulation, aueInsulation, uvUe }: NonNullable<ShapeEnvelope['attic']>, aiuArea: number, aueArea: number) => ({
  aiuInsulation, aueInsulation, ratioSource: { kind: 'ATTRIBUTABLE_AREAS' as const, aiuArea, aueArea }, uvSource: { kind: 'EXPLICIT_UV' as const, uvUe }
})

/** Table 48 factors of a surface with an unheated space behind it: neither sun nor sky (Annexe III Eqs. 112 and 113). */
export const sheltered = (bTherm: number) => ({ kind: 'DECLARED_EFFECTIVE', azimuthalMasks: [], nearMasks: [], factorSource: 'DECLARED',
  bTherm, bSolar: 0, bVoute: 0, sfC: 0, sfE: 0 })
