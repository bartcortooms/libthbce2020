// What a described house loses along its junctions. The form does not ask how they are built, so it takes details that are
// usual in a new house of masonry insulated inside, with a published coefficient for each. How they were chosen, and what
// the sources are worth: docs/studio.md, "The junctions of a described house". No study of a real house was used.
import { describedBy, wallM } from './own.ts'
import type { ShapedHouse } from '../../dist/index.js'
import type { Inputs } from './types.ts'

const thU = 'Règles Th-U 5/5 (2001 edition, unofficial copy), '
/** ψ in W/(m·K). Where a source gives a range for what the form does not know, the middle of it. */
export const usual = {
  /** Slab on the ground with insulation at its edge, 15 cm thick, near the level of the ground: 0.12 to 0.20. */
  slab: { psi: 0.16, source: thU + 'p. 11, PB-TP-I3' },
  /** Beams and blocks with thermal breaks, 12 + 4 to 16 + 4 cm: 0.22 to 0.30. The tables of one maker. */
  heavyFloor: { psi: 0.26, source: 'Avis Technique 3.1/16-886_V3, tables 1 and 2' },
  /** Timber floor, 20 to 30 cm: 0.13 to 0.19. */
  lightFloor: { psi: 0.16, source: thU + 'p. 48' },
  /** Light ceiling or slope, along the eaves and along a gable. */
  eaves: { psi: 0.04, source: thU + 'p. 58' },
  gable: { psi: 0.07, source: thU + 'p. 58' },
  outsideCorner: { psi: 0.02, source: thU + 'p. 70' },
  /** By the insulation of the wall: 0.14 to 0.18. */
  insideCorner: { psi: 0.16, source: thU + 'p. 70' },
  /** With 6 cm of insulation behind it; 2 to 10 cm give 0.13 to 0. The lintel and the jambs have 0 (p. 79). */
  sill: { psi: 0.04, source: thU + 'p. 78' }
} as const
/** Values of our own: no source was found for these two. */
export const ours = {
  ridge: { psi: 0.05, source: 'teaching value of our own' },
  /** The edge of a flat roof, as in the example house. */
  flatRoof: { psi: 0.18, source: 'teaching value of our own' }
} as const

/** A coefficient with the sun on it: 0.6 for a medium colour × ψ × Rse 0.04 (Annexe IV, Formula 274). */
function junction({ psi, source }: { psi: number; source: string }) {
  const sun = 0.6 * psi * 0.04
  return { psiValue: psi, sfC: sun, sfE: sun, source: 'Atelier described house — ' + source }
}
/** The share of the edge of a pitched roof that lies along its gables. */
function gableShare(inputs: Inputs) {
  const { answers, surfaces } = describedBy(inputs),
    { width, depth, corner, cutWidth, cutDepth, storeys } = answers,
    { wallRoof, ridge } = surfaces.bridgesM,
    // The sides of the plan where the roof ends: the short ones of a rectangle, or the end of each wing of an L.
    ends = corner === 'none' ? [Math.min(width, depth), Math.min(width, depth)] : [width - cutWidth, depth - cutDepth]
  if (storeys === 'slopes') return 1 - (2 * ridge) / wallRoof
  return ends.reduce((sum, end) => sum + end - 2 * wallM, 0) / wallRoof
}
function roofEdge(inputs: Inputs) {
  const { storeys, roof } = describedBy(inputs).answers
  if (storeys !== 'slopes' && roof === 'flat') return ours.flatRoof
  const { eaves, gable } = usual,
    share = gableShare(inputs)
  return { psi: eaves.psi + (gable.psi - eaves.psi) * share, source: gable.source + ', eaves and gables by length' }
}
/** A light or very light construction has a light floor between its levels. */
export const junctionsOf = (inputs: Inputs): ShapedHouse['envelope']['junctions'] => ({
  wallRoof: junction(roofEdge(inputs)),
  wallFloor: junction(usual.slab),
  outsideCorner: junction(usual.outsideCorner),
  insideCorner: junction(usual.insideCorner),
  intermediateFloor: junction(inputs.inertia <= 2 ? usual.lightFloor : usual.heavyFloor),
  ridge: junction(ours.ridge)
})
